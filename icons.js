const paths={
 play:'<path d="m6 3 15 9-15 9Z" fill="currentColor"/>',
 grid:'<path d="M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z"/>',
 missions:'<path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
 gamepad:'<path d="M7 6h10c2.6 0 3.6 1.9 4.2 5.1l1 6a2.45 2.45 0 0 1-4.3 2L15.4 16H8.6L6 19a2.45 2.45 0 0 1-4.3-2l1-6C3.3 7.9 4.4 6 7 6ZM6 11h4M8 9v4M15.5 12.5h.1M18 10h.1"/>',
 settings:'<path d="M10 2h4l.6 2.7 1.9.9 2.6-1.2 2.2 3.5-1.9 2.1v3.7l1.9 2.2-2.2 3.6-2.6-1.2-1.9 1-.6 2.7h-4l-.6-2.7-2-1-2.5 1.2-2.2-3.6 1.9-2.2V10L2.7 8l2.2-3.6 2.5 1.2 2-.9L10 2Z"/><circle cx="12" cy="12" r="3.45"/>',
 speaker:'<path d="M3 9h4l5-4v14l-5-4H3zM15.5 8.5a5 5 0 0 1 0 7M18 5a9.5 9.5 0 0 1 0 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6M22 9l-6 6"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6"/>',
 shrink:'<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
 up:'<path d="m5 13 7-7 7 7m-14 6 7-7 7 7"/>',
 down:'<path d="m5 5 7 7 7-7M5 11l7 7 7-7"/>',
 close:'<path d="M5 5l14 14M5 19 19 5"/>',
 ccw:'<path d="M3 4v6h6M3 10a9 9 0 1 1 3 9"/>',
 cw:'<path d="M21 4v6h-6m6 0a9 9 0 1 0-3 9"/>',
 boost:'<path d="M13 2 4 14h7l-1 8 10-13h-7z"/>',
 target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/>',
 rocket:'<path d="M9 16 5 15l-2-4 5-1C12 4 15 3 21 3c0 6-2 9-7 13l-1 5-4-2ZM7 17l-4 4"/><circle cx="15" cy="9" r="1.5"/>',
 map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
 pause:'<path stroke-width="3.4" d="M8 5v14M16 5v14"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
 check:'<path d="m4 12 5 5L20 6"/>'
}
export const icon=k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+paths[k]+'</svg>'

