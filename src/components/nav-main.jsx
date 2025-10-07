'use client';
import { Link, useLocation } from 'react-router-dom';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

export function NavMain({ items }) {
  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);
  const normalizedGroups = hasGroupedStructure
    ? items
    : [{ items: Array.isArray(items) ? items : [] }];
  const location = useLocation();

  const isPathActive = (item) => {
    if (typeof item.isActive === 'boolean') {
      return item.isActive;
    }

    if (typeof item.url !== 'string') {
      return false;
    }

    const normalizedUrl = item.url.replace(/\/$/, '');
    const pathname = location.pathname.replace(/\/$/, '');

    if (!normalizedUrl) {
      return false;
    }

    return pathname === normalizedUrl || pathname.startsWith(`${normalizedUrl}/`);
  };

  return (
    <div className="flex flex-col">
      {normalizedGroups.map((group, index) => (
        <SidebarGroup
          key={group.label ?? index}
          className={cn('p-0', group.label === 'PLATFORM' ? 'mt-6' : index > 0 ? 'mt-4' : null)}
        >
          {group.label ? <SidebarGroupLabel>{group.label}</SidebarGroupLabel> : null}
          <SidebarMenu>
            {(group.items ?? []).map((item) => {
              const isActive = isPathActive(item);

              return (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={isActive}>
                    <Link to={item.url} aria-current={isActive ? 'page' : undefined}>
                      {item.icon ? (
                        typeof item.icon === 'string' ? (
                          <img src={item.icon} alt="" className="h-4 w-4" />
                        ) : (
                          <item.icon />
                        )
                      ) : null}
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </div>
  );
}
