import { DATA_ATTR_BOARD_MODE } from "@/shared/constants";
import { THEME_TOKENS } from "@/shared/themes";
import type { BoardMode, ConcreteThemeId } from "@/shared/types";

const DATA_ATTR_BOARD_SCHEME = "data-aclg-board-scheme";

const WHITEBOARD_CONTAINER_SELECTOR = [
  '[class^="whiteboardWrapper--"]',
  '[class*=" whiteboardWrapper--"]',
  '[class^="whiteboardOverlay--"]',
  '[class*=" whiteboardOverlay--"]',
].join(", ");

export function applyWhiteboardMode(
  doc: Document,
  mode: BoardMode,
  concreteThemeId: ConcreteThemeId
): void {
  if (mode === "original") {
    restoreWhiteboard(doc);
    return;
  }

  const root = doc.documentElement;
  if (!root) return;

  const scheme = THEME_TOKENS[concreteThemeId]?.colorScheme ?? "dark";
  root.setAttribute(DATA_ATTR_BOARD_MODE, mode);

  if (mode === "match-theme") {
    root.setAttribute(DATA_ATTR_BOARD_SCHEME, scheme);
  } else {
    root.removeAttribute(DATA_ATTR_BOARD_SCHEME);
  }

  const containers = doc.querySelectorAll<HTMLElement>(WHITEBOARD_CONTAINER_SELECTOR);
  for (const el of containers) {
    el.setAttribute(DATA_ATTR_BOARD_MODE, mode);
    if (mode === "match-theme") {
      el.setAttribute(DATA_ATTR_BOARD_SCHEME, scheme);
    } else {
      el.removeAttribute(DATA_ATTR_BOARD_SCHEME);
    }
  }
}

export function restoreWhiteboard(doc: Document): void {
  const root = doc.documentElement;
  if (root) {
    root.removeAttribute(DATA_ATTR_BOARD_MODE);
    root.removeAttribute(DATA_ATTR_BOARD_SCHEME);
  }

  const containers = doc.querySelectorAll<HTMLElement>(
    `[${DATA_ATTR_BOARD_MODE}], [${DATA_ATTR_BOARD_SCHEME}]`
  );
  for (const el of containers) {
    el.removeAttribute(DATA_ATTR_BOARD_MODE);
    el.removeAttribute(DATA_ATTR_BOARD_SCHEME);
  }
}
