import { ROUTE_BREADCRUMBS } from '@/constants/breadcrumbs';
import { useLocation, matchPath } from 'react-router-dom';

export const useBreadcrumbs = () => {
  const location = useLocation();

  const FROM_OVERRIDES = {
    marketplace: { title: 'Marketplace', href: '/marketplace' },
    flows: { title: 'Flows', href: '/flows' },
  };

  for (const route of ROUTE_BREADCRUMBS) {
    const match = matchPath({ path: route.path, end: true }, location.pathname);

    if (match) {
      const params = match.params;
      const from = location.state?.from;

      const breadcrumbs = route.breadcrumbs.map((crumb, index) => {
        // For the parent (first) crumb on /flows/:flowId, override based on referrer
        if (index === 0 && params.flowId && from && FROM_OVERRIDES[from]) {
          return FROM_OVERRIDES[from];
        }

        if (crumb.title === 'Section' && params.section) {
          return {
            ...crumb,
            title: params.section.charAt(0).toUpperCase() + params.section.slice(1),
          };
        }

        return crumb;
      });

      return breadcrumbs;
    }
  }

  return [];
};
