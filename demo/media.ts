import type { MediaItem } from '../src';

export const media = {
  cloudflare: {
    src: 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8',
    title: 'Voorbeeldvideo van Cloudflare Stream',
    chapters: [{ time: 0, title: 'Begin' }, { time: '0:10', title: 'Midden' }, { time: '0:22', title: 'Afsluiting' }],
    captions: [{ src: './ondertitels.vtt', label: 'Nederlands', lang: 'nl' }],
  },
  youtube: { src: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'Big Buck Bunny' },
  loom: { src: 'https://www.loom.com/share/09b1aa507cb846138847bf8e98b56a71', title: 'Loom-opname' },
  vimeo: { src: 'https://vimeo.com/22439234', title: 'Vimeo-video' },
  bestand: { src: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4', title: 'Eigen mp4-bestand' },
  hls: { src: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', title: 'HLS-stream van een andere server' },
  audio: { src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3', title: 'Geluidsfragment' },
} satisfies Record<string, MediaItem>;

export type SourceName = Exclude<keyof typeof media, 'audio'>;
export const sourceNames: Record<SourceName, string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', loom: 'Loom', vimeo: 'Vimeo', bestand: 'Mp4', hls: 'HLS',
};
