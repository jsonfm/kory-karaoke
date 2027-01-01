const PATHS = {
  play: { d: 'M8.5 5.5 18.5 12 8.5 18.5z', fill: true },
  pause: { d: 'M7.5 5.5h1.5v13H7.5zM15 5.5h1.5v13H15z', fill: true },
  expand: { d: 'M4.5 9.5v-5h5M14.5 4.5h5v5M19.5 14.5v5h-5M9.5 19.5h-5v-5', fill: false },
  shrink: { d: 'M9.5 4.5v5h-5M19.5 9.5h-5v-5M14.5 19.5v-5h5M4.5 14.5h5v5', fill: false },
  mic: { d: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5', fill: false },
  micOff: { d: 'M9 9v2.5a3 3 0 0 0 4.5 2.6M15 10.5v-4a3 3 0 0 0-5.6-1.5M5.5 11.5a6.5 6.5 0 0 0 10 5.5M18.5 11.5a6.5 6.5 0 0 1-.6 2.7M12 18v2.5M4 4l16 16', fill: false },
  alert: { d: 'M12 4 21 19.5H3zM12 10v4M12 16.8v.1', fill: false },
  plus: { d: 'M12 5v14M5 12h14', fill: false },
  up: { d: 'M12 19V5.5M6 11l6-5.5 6 5.5', fill: false },
  close: { d: 'M6 6l12 12M18 6L6 18', fill: false },
  back: { d: 'M14.5 5l-7 7 7 7', fill: false },
  exit: { d: 'M10.5 4.5h-5v15h5M10 12h9.5M15.5 7.5 20 12l-4.5 4.5', fill: false },
  search: { d: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5', fill: false },
  settings: { d: 'M4 7.5h8M18 7.5h2M15 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4 16.5h2M12 16.5h8M9 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', fill: false },
  notes: { d: 'M2.7 15.5h4v2.2h-4zM10 6h4.6v2.2H10zM17.8 11h3.5v2.2h-3.5z', fill: true },
  smile: { d: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.2 9.8v.4M14.8 9.8v.4M8.5 14a4.3 4.3 0 0 0 7 0', fill: false },
  dice: { d: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8 8.4a.4.4 0 1 0 .8 0 .4.4 0 1 0-.8 0M11.6 12a.4.4 0 1 0 .8 0 .4.4 0 1 0-.8 0M15.2 15.6a.4.4 0 1 0 .8 0 .4.4 0 1 0-.8 0', fill: false },
  down: { d: 'M5 9.5l7 6.5 7-6.5', fill: false },
};

export default function Icon(props: { name: keyof typeof PATHS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" class="icon">
      <path
        d={PATHS[props.name].d}
        fill={PATHS[props.name].fill ? 'currentColor' : 'none'}
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}
