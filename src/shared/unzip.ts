const END_OF_DIRECTORY = 0x06054b50;
const END_SIZE = 22;
const ENTRY_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const STORED = 0;

/** Reads the .txt files of a .zip, skipping the hidden files macOS adds. */
export async function unzipCharts(zip: ArrayBuffer): Promise<[name: string, content: ArrayBuffer][]> {
  try {
    const view = new DataView(zip);
    const charts: [string, ArrayBuffer][] = [];
    let end = zip.byteLength - END_SIZE;
    while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) end--;
    if (end < 0) throw new Error('missing end of directory');

    let entry = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      const method = view.getUint16(entry + 10, true);
      const size = view.getUint32(entry + 20, true);
      const nameLength = view.getUint16(entry + 28, true);
      const header = view.getUint32(entry + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(zip, entry + ENTRY_SIZE, nameLength)).split('/').pop()!;
      entry += ENTRY_SIZE + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
      if (!/\.txt$/i.test(name) || name.startsWith('._')) continue;

      const start = header + LOCAL_HEADER_SIZE + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
      const data = new Blob([zip.slice(start, start + size)]);
      const content = method === STORED ? data : new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw')));
      charts.push([name, await content.arrayBuffer()]);
    }
    return charts;
  } catch {
    throw new Error('No se pudo abrir este .zip. Comprime la carpeta otra vez, sin contraseña.');
  }
}
