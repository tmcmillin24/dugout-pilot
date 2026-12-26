/** Column geometry uses the actual parent width, including iPad window resizing. */
export function columnLayout(width: number, count: number, gap = 22, minimum = 350) {
  const columns = Math.max(1, count);
  const wide = columns > 1 && width >= columns * minimum + (columns - 1) * gap;
  return { wide, columnWidth: wide ? Math.max(0, (width - gap * (columns - 1)) / columns) : Math.max(0, width) };
}

export function webWorkspaceLayout(width: number) {
  return {
    desktop: width >= 1050,
    maxWidth: 1600,
    gutter: width >= 1440 ? 44 : width >= 1050 ? 32 : width >= 600 ? 24 : 16,
  };
}
