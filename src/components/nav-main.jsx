import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

import { cn } from '@/lib/utils';

export function NavMain({ items }) {
  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);

  const normalizedGroups = hasGroupedStructure
    ? items
    : [{ items: Array.isArray(items) ? items : [] }];

  const location = useLocation();
  const sidebar = useSidebar();

  const isCollapsed = sidebar.state === 'collapsed';
  const showLabels = !isCollapsed;

  const isPathActive = (item) => {
    if (typeof item.isActive === 'boolean') return item.isActive;
    if (typeof item.url !== 'string') return false;

    const itemPath = item.url.split('?')[0].replace(/\/$/, '');
    const currentPath = location.pathname.replace(/\/$/, '');

    return itemPath && (currentPath === itemPath || currentPath.startsWith(`${itemPath}/`));
  };

  return (
    <div className="flex flex-col gap-1">
      {normalizedGroups.map((group, index) => (
        <SidebarGroup
          key={group.label ?? index}
          className={cn(
            'p-0',
            showLabels && (group.label === 'PLATFORM' ? 'mt-6' : index > 0 ? 'mt-4' : null)
          )}
        >
          {showLabels && group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}

          <SidebarMenu>
            {(group.items ?? []).map((item) => {
              const isExternal = Boolean(item.external);
              const isActive = !isExternal && isPathActive(item);
              const hasSubItems = item.items && item.items.length > 0;

              const icon = item.icon ? (
                typeof item.icon === 'string' ? (
                  <img src={item.icon} alt="" className="h-4 w-4" />
                ) : (
                  <item.icon />
                )
              ) : null;

              if (hasSubItems) {
                return (
                  <Collapsible
                    key={item.title}
                    asChild
                    defaultOpen={isActive}
                    className="group/collapsible"
                  >
                    <SidebarMenuItem className="z-10">
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton
                          tooltip={isCollapsed ? item.title : undefined}
                          isActive={isActive}
                          asChild
                          className={cn(isCollapsed && 'justify-center')}
                        >
                          <Link to={item.url}>
                            {icon}
                            {showLabels && <span>{item.title}</span>}
                            {showLabels && (
                              <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                            )}
                          </Link>
                        </SidebarMenuButton>
                      </CollapsibleTrigger>

                      {showLabels && (
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.items.map((subItem) => {
                              const subIsActive = isPathActive(subItem);
                              return (
                                <SidebarMenuSubItem key={subItem.title}>
                                  <SidebarMenuSubButton asChild isActive={subIsActive}>
                                    <Link to={subItem.url}>
                                      <span>{subItem.title}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      )}
                    </SidebarMenuItem>
                  </Collapsible>
                );
              }

              const content = isExternal ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {icon}
                  {showLabels && <span>{item.title}</span>}
                </a>
              ) : (
                <Link to={item.url} aria-current={isActive ? 'page' : undefined}>
                  {icon}
                  {showLabels && <span>{item.title}</span>}
                </Link>
              );

              return (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive}
                    tooltip={isCollapsed && hasSubItems ? item.title : undefined}
                    className={cn(isCollapsed && 'justify-center')}
                  >
                    {content}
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
