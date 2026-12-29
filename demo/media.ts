import type { MediaItem } from '../src';

export const media = {
  cloudflare: {
    src: 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8',
    title: 'Sample video from Cloudflare Stream',
    chapters: [{ time: 0, title: 'Start' }, { time: '0:10', title: 'Middle' }, { time: '0:22', title: 'Wrap-up' }],
    captions: [{ src: './captions.vtt', label: 'English', lang: 'en' }],
  },
  youtube: { src: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'Big Buck Bunny' },
  loom: { src: 'https://www.loom.com/share/09b1aa507cb846138847bf8e98b56a71', title: 'Loom recording' },
  vimeo: { src: 'https://vimeo.com/22439234', title: 'Vimeo video' },
  file: { src: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4', title: 'Own mp4 file', thumbnails: './thumbnails.vtt' },
  hls: { src: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', title: 'HLS stream from another server' },
  audio: { src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3', title: 'Audio clip' },
} satisfies Record<string, MediaItem>;

export type SourceName = Exclude<keyof typeof media, 'audio'>;
export const sourceNames: Record<SourceName, string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', loom: 'Loom', vimeo: 'Vimeo', file: 'Mp4', hls: 'HLS',
};
