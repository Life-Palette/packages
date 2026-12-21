import {
  Archive,
  AudioLines,
  BookOpen,
  Box,
  Database,
  File,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Package,
  Palette,
  Presentation,
  ScanText,
  Type,
} from "lucide-react";

const icons = {
  archive: Archive,
  audio: AudioLines,
  book: BookOpen,
  code: FileCode2,
  data: Database,
  design: Palette,
  document: FileText,
  file: File,
  font: Type,
  image: FileImage,
  installer: Package,
  model: Box,
  pdf: ScanText,
  presentation: Presentation,
  sheet: FileSpreadsheet,
  video: Film,
};

type FileCategory = keyof typeof icons;

const extensions: Partial<Record<FileCategory, string>> = {
  archive: "zip rar 7z tar gz bz2 xz tgz tbz2 txz zst",
  audio: "mp3 wav flac aac m4a ogg oga opus aiff aif wma amr mid midi",
  book: "epub mobi azw azw3 cbz cbr",
  code: "html htm css scss less js jsx ts tsx mjs cjs vue svelte py go rs java kt c cpp h cs php rb sh ps1 bat cmd sql",
  data: "json jsonl xml yaml yml toml ini db sqlite sqlite3",
  design: "psd ai eps fig sketch xd afdesign xcf",
  document: "doc docx odt rtf pages txt md markdown log",
  font: "ttf otf woff woff2 ttc",
  image:
    "jpg jpeg png gif webp avif svg bmp heic heif tiff tif ico dng raw cr2 cr3 nef arw",
  installer: "exe msi msix msp apk ipa dmg pkg appimage deb rpm",
  model: "obj gltf glb stl fbx blend 3mf step stp",
  pdf: "pdf",
  presentation: "ppt pptx odp key",
  sheet: "xls xlsx xlsm xlsb ods csv tsv numbers",
  video: "mp4 mov webm mkv avi m4v mpeg mpg 3gp flv wmv",
};

const categoryByExtension = new Map(
  Object.entries(extensions).flatMap(([category, list]) =>
    list
      .split(" ")
      .map((extension) => [extension, category as FileCategory] as const)
  )
);

function getFileCategory(name: string, type: string): FileCategory {
  const mime = type.toLowerCase().split(";", 1)[0]?.trim() ?? "";
  if (mime === "application/pdf") {
    return "pdf";
  }
  if (mime.startsWith("audio/")) {
    return "audio";
  }
  if (mime.startsWith("video/")) {
    return "video";
  }
  if (mime.startsWith("font/")) {
    return "font";
  }
  if (mime.startsWith("model/")) {
    return "model";
  }
  if (/spreadsheet|ms-excel|text\/(csv|tab-separated-values)/.test(mime)) {
    return "sheet";
  }
  if (/presentation|ms-powerpoint/.test(mime)) {
    return "presentation";
  }
  if (/wordprocessing|msword|opendocument\.text|\/rtf$/.test(mime)) {
    return "document";
  }
  if (
    /\/(x-)?(zip|7z-compressed|rar|rar-compressed|tar|gzip|bzip2|xz|zstd)$/.test(
      mime
    ) ||
    mime === "application/vnd.rar"
  ) {
    return "archive";
  }
  if (mime === "application/epub+zip") {
    return "book";
  }
  const extension = name.match(/\.([^.]+)$/)?.[1]?.toLowerCase();
  if (extension) {
    const category = categoryByExtension.get(extension);
    if (category) {
      return category;
    }
  }
  if (mime.startsWith("image/")) {
    return "image";
  }
  if (/\/(json|xml|yaml)(\+|$)/.test(mime) || /[+]json$/.test(mime)) {
    return "data";
  }
  if (/javascript|typescript/.test(mime)) {
    return "code";
  }
  if (mime.startsWith("text/")) {
    return "document";
  }
  return "file";
}

export function FileTypeIcon({
  name,
  type,
  size = 22,
}: {
  name: string;
  type: string;
  size?: number;
}) {
  const category = getFileCategory(name, type);
  const Icon = icons[category];
  return (
    <Icon aria-hidden data-file-icon={category} size={size} strokeWidth={1.5} />
  );
}
