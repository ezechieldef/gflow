<script setup lang="ts">
const paths = {
  atelier: 'M4 6h16v12H4z M8 6v12 M16 6v12 M4 10h4m-4 4h4m8-4h4m-4 4h4',
  home: 'M3 11l9-8 9 8 M5 10v10h14V10 M10 20v-6h4v6',
  gallery: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  storyboard: 'M3 4h18v16H3z M3 10h18 M11 4v6 M8 14h8 M8 17h6',
  montage: 'M3 5h18v14H3z M3 11h18 M9 5v6 M15 11v8',
  arrowDown: 'M12 4v16 M5 13l7 7 7-7',
  pause: 'M9 5v14 M15 5v14',
  spark: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z',
  upload: 'M12 16V3 M7 8l5-5 5 5 M4 15v5h16v-5',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7',
  panel: 'M3 5h18v14H3z M9 5v14 M16 10l-2 2 2 2',
  folder: 'M3 6h7l2 3h9v11H3z',
  image: 'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.01',
  video: 'M3 6h12v12H3z M15 10l6-4v12l-6-4',
  play: 'M9 5l11 7-11 7z',
  plus: 'M12 5v14 M5 12h14',
  close: 'M6 6l12 12 M18 6L6 18',
  arrowUp: 'M12 20V4 M5 11l7-7 7 7',
  arrowRight: 'M4 12h16 M13 5l7 7-7 7',
  settings: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4',
  check: 'M5 12.5l4.5 4.5L19 7',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  moreVertical: 'M12 5h.01 M12 12h.01 M12 19h.01',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  search: 'M21 21l-4.3-4.3 M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  download: 'M12 4v12 M7 11l5 5 5-5 M4 20h16',
  back: 'M20 12H4 M11 5l-7 7 7 7',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z',
  retry: 'M20 11a8 8 0 1 0-2.3 5.7 M20 4v7h-7',
  expand: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M12 6v6l4 2',
} as const

defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
