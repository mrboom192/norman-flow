// "Reusable tools" tutorial videos (Menu → Reusable tools videos).
// Edit this list to add videos: paste a share link (YouTube, Google Drive,
// etc.) into `url`. Videos without a url show as "Video coming soon";
// `bundled` videos ship with the app and play on the page.

export type ToolId = "excel" | "colab" | "powerbi";

export type Tool = {
  id: ToolId;
  name: string;
  /** One line about what the tool is for. */
  about: string;
  /** Still being built: shown with an "In development" tag. */
  inDevelopment?: boolean;
};

export type ToolVideo = {
  id: string;
  tool: ToolId;
  title: string;
  description: string;
  /** e.g. "6 min" */
  length?: string;
  /** Share link to the video. Leave out until the video is ready. */
  url?: string;
  /** A video bundled with the app, played right on the page. */
  bundled?: "colab-walkthrough";
};

export const tools: Tool[] = [
  {
    id: "excel",
    name: "Norman Flow Excel tool",
    about:
      "The macro-enabled workbook City staff use to re-rank with new data. After Update Rankings, save it and import the workbook itself into the app.",
  },
  {
    id: "colab",
    name: "Google Colab notebook",
    about:
      "The same analysis as the Excel tool, run in a browser notebook. Both give identical results.",
  },
  {
    id: "powerbi",
    name: "Power BI",
    about: "Dashboards for exploring the rankings.",
    inDevelopment: true,
  },
];

export const toolVideos: ToolVideo[] = [
  {
    id: "excel-rerank",
    tool: "excel",
    title: "Re-rank with new traffic and crash data",
    description:
      "Add a new year of counts and crashes, run the macros, and check the results.",
  },
  {
    id: "excel-export",
    tool: "excel",
    title: "Create the results file and import it into the app",
    description:
      "Click Update Rankings, save the workbook, then choose it in Add new data & re-rank in Norman Flow.",
  },
  {
    id: "colab-run",
    tool: "colab",
    title: "Google Colab walkthrough",
    description:
      "Open the notebook, upload the data files, run every cell and download the results.",
    length: "2:43",
    bundled: "colab-walkthrough",
  },
  {
    id: "powerbi-overview",
    tool: "powerbi",
    title: "Explore the rankings in Power BI",
    description: "A tour of the dashboards once the Power BI tool is ready.",
  },
];
