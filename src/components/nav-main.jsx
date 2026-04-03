import { useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenuAction,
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
import ConvHistory from './conv-history';

export function NavMain({ items }) {
  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);

  const normalizedGroups = hasGroupedStructure
    ? items
    : [{ items: Array.isArray(items) ? items : [] }];

  const location = useLocation();
  const sidebar = useSidebar();

  const isMobile = sidebar?.isMobile ?? false;
  const isCollapsed = !isMobile && sidebar?.state === 'collapsed';
  const showLabels = !isCollapsed || isMobile;

  // Function to close sidebar on mobile when clicking menu items
  const handleMobileMenuClick = () => {
    if (isMobile && sidebar?.setOpenMobile) {
      sidebar.setOpenMobile(false);
    }
  };

  const isPathActive = (item) => {
    if (typeof item.isActive === 'boolean') return item.isActive;

    if (Array.isArray(item.items) && item.items.some(isPathActive)) {
      return true;
    }

    if (typeof item.url !== 'string') return false;

    const itemPath = item.url.split('?')[0].replace(/\/$/, '');
    const currentPath = location.pathname.replace(/\/$/, '');

    return itemPath && (currentPath === itemPath || currentPath.startsWith(`${itemPath}/`));
  };

  const [openItems, setOpenItems] = useState({});

  return (
    <div className="flex flex-col gap-1">
      {normalizedGroups.map((group, index) => (
        <SidebarGroup
          key={group.label ?? index}
          className={cn(
            'p-0',
            isCollapsed && 'pt-3',
            showLabels && (group.label === 'PLATFORM' ? 'mt-2' : index > 0 ? 'mt-2' : null)
          )}
        >
          {showLabels && group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}

          <SidebarMenu>
            {(group.items ?? []).map((item) => {
              if (item.type === 'conv-history') {
                return (
                  <SidebarMenuItem key="conv-history">
                    <ConvHistory />
                  </SidebarMenuItem>
                );
              }

              const isExternal = Boolean(item.external);
              const isActive = !isExternal && isPathActive(item);
              const hasSubItems = item.items && item.items.length > 0;
              const itemKey = item.url || item.title;
              const isOpen = Object.prototype.hasOwnProperty.call(openItems, itemKey)
                ? openItems[itemKey]
                : isActive;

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
                    open={isOpen}
                    onOpenChange={(nextOpen) =>
                      setOpenItems((current) => ({ ...current, [itemKey]: nextOpen }))
                    }
                    className="group/collapsible"
                  >
                    <SidebarMenuItem className="z-10">
                      {isCollapsed ? (
                        <SidebarMenuButton
                          type="button"
                          tooltip={item.title}
                          aria-label={item.title}
                          isActive={isActive}
                          onClick={() => {
                            sidebar.setOpen?.(true);
                            setOpenItems((current) => ({ ...current, [itemKey]: true }));
                          }}
                          className="justify-center"
                        >
                          {icon}
                        </SidebarMenuButton>
                      ) : (
                        <>
                          <SidebarMenuButton asChild isActive={isActive}>
                            <Link
                              to={item.url}
                              onClick={() => {
                                setOpenItems((current) => ({ ...current, [itemKey]: true }));
                                handleMobileMenuClick();
                              }}
                            >
                              {icon}
                              <span>{item.title}</span>
                            </Link>
                          </SidebarMenuButton>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuAction
                              aria-label={`Toggle ${item.title}`}
                              className="data-[state=open]:rotate-90"
                            >
                              <ChevronRight />
                            </SidebarMenuAction>
                          </CollapsibleTrigger>
                        </>
                      )}

                      {showLabels && (
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.items.map((subItem) => {
                              const subIsActive = isPathActive(subItem);
                              return (
                                <SidebarMenuSubItem key={subItem.title}>
                                  <SidebarMenuSubButton asChild isActive={subIsActive}>
                                    <Link to={subItem.url} onClick={handleMobileMenuClick}>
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
                <Link
                  to={item.url}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={handleMobileMenuClick}
                >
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
