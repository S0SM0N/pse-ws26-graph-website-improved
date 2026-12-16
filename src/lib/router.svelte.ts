/** Minimal hash router: `#/` → home, `#/workspace/GIRG` → workspace with GIRG preselected. */
function parse(): string[] {
  return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

class Router {
  segments = $state<string[]>(parse());

  constructor() {
    window.addEventListener('hashchange', () => (this.segments = parse()));
  }

  go(path: string) {
    location.hash = path.startsWith('#') ? path : `#${path}`;
  }
}

export const router = new Router();
