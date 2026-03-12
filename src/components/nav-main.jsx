import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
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
import { cn } from '@/lib/utils';
import { ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export function NavMain({ items }) {
  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);
  const normalizedGroups = hasGroupedStructure
    ? items
    : [{ items: Array.isArray(items) ? items : [] }];
  const location = useLocation();
  const sidebar = useSidebar();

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
                // click handler: when collapsed (icon-only) open the sidebar instead of toggling the collapsible
                const handleCollapsedClick = (e) => {
                  // Only intercept on desktop collapsed state
                  if (sidebar?.state === 'collapsed' && !sidebar?.isMobile) {
                    e.preventDefault();
                    // Prevent the Radix Collapsible handler (attached to same element) from running
                    if (
                      e.nativeEvent &&
                      typeof e.nativeEvent.stopImmediatePropagation === 'function'
                    ) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                    // Open the sidebar (expand)
                    sidebar.setOpen(true);
                    // Do not toggle the submenu yet; user can click again to expand submenu
                  }
                };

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
                          tooltip={item.title}
                          isActive={isActive}
                          onClick={handleCollapsedClick}
                        >
                          {icon}
                          <span>{item.title}</span>
                          <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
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
                    </SidebarMenuItem>
                  </Collapsible>
                );
              }

              const content = isExternal ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {icon}
                  <span>{item.title}</span>
                </a>
              ) : (
                <Link to={item.url} aria-current={isActive ? 'page' : undefined}>
                  {icon}
                  <span>{item.title}</span>
                </Link>
              );

              return (
                <SidebarMenuItem key={item.title} className="z-10">
                  <SidebarMenuButton asChild isActive={isActive}>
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
