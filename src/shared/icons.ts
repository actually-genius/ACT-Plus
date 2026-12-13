import {
  ArrowDown,
  ArrowDownToLine,
  BarChart2,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Eraser,
  FileText,
  Folder,
  Hand,
  HelpCircle,
  Link2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Moon,
  MoreHorizontal,
  Palette,
  PenTool,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Type,
  Undo2,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  X,
  createElement,
} from "lucide";

const ICONS = {
  "arrow-down": ArrowDown,
  "arrow-down-to-line": ArrowDownToLine,
  mic: Mic,
  "mic-off": MicOff,
  video: Video,
  "video-off": VideoOff,
  "monitor-up": MonitorUp,
  "monitor-off": MonitorOff,
  hand: Hand,
  send: Send,
  users: Users,
  "message-square": MessageSquare,
  "file-text": FileText,
  "help-circle": HelpCircle,
  "bar-chart-2": BarChart2,
  folder: Folder,
  "link-2": Link2,
  "pen-tool": PenTool,
  "maximize-2": Maximize2,
  "minimize-2": Minimize2,
  "more-horizontal": MoreHorizontal,
  settings: Settings,
  palette: Palette,
  check: Check,
  x: X,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  bell: Bell,
  wifi: Wifi,
  "volume-2": Volume2,
  "volume-x": VolumeX,
  sparkles: Sparkles,
  sun: Sun,
  moon: Moon,
  "refresh-cw": RefreshCw,
  "sliders-horizontal": SlidersHorizontal,
  eraser: Eraser,
  square: Square,
  circle: Circle,
  type: Type,
  "undo-2": Undo2,
  "redo-2": Redo2,
  plus: Plus,
  search: Search,
} as const;

export type IconName = keyof typeof ICONS;

export interface CreateLucideIconOptions {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function createLucideIcon(
  name: IconName,
  opts: CreateLucideIconOptions = {}
): SVGSVGElement {
  const { size = 18, strokeWidth = 1.75, className } = opts;
  const iconNode = ICONS[name];
  const attrs: Record<string, string | number> = {
    width: size,
    height: size,
    "stroke-width": strokeWidth,
    "aria-hidden": "true",
    focusable: "false",
    class: className ? `aclg-icon ${className}` : "aclg-icon",
  };
  return createElement(iconNode, attrs) as SVGSVGElement;
}
