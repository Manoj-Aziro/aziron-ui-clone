import { ROUTE_BREADCRUMBS } from '@/constants/breadcrumbs';
import { useLocation, matchPath } from 'react-router-dom';

export const useBreadcrumbs = () => {
  const location = useLocation();

  for (const route of ROUTE_BREADCRUMBS) {
    const match = matchPath({ path: route.path, end: true }, location.pathname);

    if (match) {
      const params = match.params;

      const breadcrumbs = route.breadcrumbs.map((crumb) => {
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
