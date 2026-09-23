export default defineBackground(() => {
  // Chrome/Edge: the toolbar button opens the side panel
  // Firefox: the same entrypoint becomes a sidebar, toggled from the button
  if (import.meta.env.FIREFOX) {
    browser.action.onClicked.addListener(() => {
      (browser as any).sidebarAction.toggle();
    });
  } else {
    (browser as any).sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
});
