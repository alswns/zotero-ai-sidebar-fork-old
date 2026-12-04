export class AISidebarComposeParent extends JSWindowActorParent {
  receiveMessage({ name }) {
    if (name !== 'toggle') return;
    // Only the plugin's own sidebar browser may toggle; the window is handed to the add-on through an observer.
    const embedder = this.browsingContext.top.embedderElement;
    if (embedder?.parentNode?.id !== 'aisidebar-sidebar') return;
    Services.obs.notifyObservers(embedder.ownerGlobal, 'aisidebar-toggle-request');
  }
}
