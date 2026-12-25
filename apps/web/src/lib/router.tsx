import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode
} from 'react';

export type MatchedRoute =
  | { name: 'login' }
  | { name: 'board' }
  | { name: 'initiative_detail'; initiativeId: string }
  | { name: 'clients' }
  | { name: 'settings_mcp' }
  | { name: 'settings_team' }
  | { name: 'not_found' };

export function matchRoute(pathname: string): MatchedRoute {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (clean === '/') {
    return { name: 'board' };
  }
  if (clean === '/login') {
    return { name: 'login' };
  }
  if (clean === '/clients') {
    return { name: 'clients' };
  }
  if (clean === '/settings/mcp') {
    return { name: 'settings_mcp' };
  }
  if (clean === '/settings/team') {
    return { name: 'settings_team' };
  }
  const initiativeMatch = /^\/initiatives\/([^/]+)$/.exec(clean);
  if (initiativeMatch?.[1]) {
    try {
      return {
        name: 'initiative_detail',
        initiativeId: decodeURIComponent(initiativeMatch[1])
      };
    } catch {
      return { name: 'not_found' };
    }
  }
  return { name: 'not_found' };
}

interface LocationState {
  pathname: string;
  search: string;
  route: MatchedRoute;
  params: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<LocationState | null>(null);

function readLocation() {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '' };
  }
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || ''
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(readLocation);

  useEffect(() => {
    const onPopState = () => setLoc(readLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    if (typeof window === 'undefined') {
      return;
    }
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === to) {
      return;
    }
    if (options?.replace) {
      window.history.replaceState({}, '', to);
    } else {
      window.history.pushState({}, '', to);
    }
    setLoc(readLocation());
    window.scrollTo({ top: 0 });
  }, []);

  const value = useMemo<LocationState>(
    () => ({
      pathname: loc.pathname,
      search: loc.search,
      route: matchRoute(loc.pathname),
      params: new URLSearchParams(loc.search),
      navigate
    }),
    [loc.pathname, loc.search, navigate]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useLocation(): LocationState {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useLocation must be used inside RouterProvider');
  }
  return ctx;
}

export function useNavigate() {
  return useLocation().navigate;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  replace?: boolean;
}

export function Link({ to, replace, onClick, ...rest }: LinkProps) {
  const navigate = useNavigate();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      rest.target === '_blank'
    ) {
      return;
    }
    event.preventDefault();
    navigate(to, { replace });
  };

  return <a href={to} onClick={handleClick} {...rest} />;
}
