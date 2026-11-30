// The app's videos. Each is bundled, never autoplays and shows its first
// frame until tapped (WalkthroughVideo). Only the Excel walkthrough exists
// today; the team walkthrough slot stays hidden until its file is added.

export type VideoInfo = {
  title: string;
  /** "1:08" */
  length: string;
  /** "1 minute 8 seconds", for screen readers. */
  spokenLength: string;
  aspectRatio: number;
};

/** In the Excel tool section (assets/videos/excel-walkthrough.mp4). */
export const excelWalkthrough: VideoInfo = {
  title: "Excel walkthrough",
  length: "1:08",
  spokenLength: "1 minute 8 seconds",
  aspectRatio: 16 / 9,
};

/**
 * The walkthrough with our team, near the top of Menu → Resources. Hidden
 * while null. To add it: put the .mp4 (fast-start) and a first-frame .jpg in
 * assets/, then set this to
 *   { ...info, source: require("../../assets/videos/team-walkthrough.mp4"),
 *     poster: require("../../assets/images/team-walkthrough-poster.jpg") }
 */
export const teamWalkthrough:
  | (VideoInfo & {
      source: number;
      poster: number;
    })
  | null = null;
