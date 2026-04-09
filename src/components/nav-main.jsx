import { useEffect, useRef, useState } from 'react';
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
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ConvHistory from './conv-history';

export function NavMain({ items }) {
  const LABEL_ANIMATION_MS = 300;
  const LABEL_TRANSITION = `max-width ${LABEL_ANIMATION_MS}ms ease-in-out, opacity ${LABEL_ANIMATION_MS}ms ease-in-out, margin-left ${LABEL_ANIMATION_MS}ms ease-in-out, transform ${LABEL_ANIMATION_MS}ms ease-in-out`;

  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);

  const normalizedGroups = hasGroupedStructure
    ? items
    : [{ items: Array.isArray(items) ? items : [] }];

  const location = useLocation();
  const navigate = useNavigate();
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
  const [hoveredItemKey, setHoveredItemKey] = useState(null);
  const [lockedClosedItemKey, setLockedClosedItemKey] = useState(null);
  const labelCloseTimerRef = useRef(null);
  const labelUnlockTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (labelCloseTimerRef.current) {
        window.clearTimeout(labelCloseTimerRef.current);
      }
      if (labelUnlockTimerRef.current) {
        window.clearTimeout(labelUnlockTimerRef.current);
      }
    },
    []
  );

  const handleCollapsedIconMouseEnter = (itemKey) => {
    if (lockedClosedItemKey === itemKey) {
      return;
    }
    setHoveredItemKey(itemKey);
  };

  const startCollapsedLabelClose = (itemKey, keepLocked = true) => {
    setHoveredItemKey(null);
    setLockedClosedItemKey(itemKey);

    if (labelUnlockTimerRef.current) {
      window.clearTimeout(labelUnlockTimerRef.current);
    }

    if (!keepLocked) {
      labelUnlockTimerRef.current = window.setTimeout(() => {
        setLockedClosedItemKey((current) => (current === itemKey ? null : current));
      }, LABEL_ANIMATION_MS);
    }
  };

  const handleCollapsedIconMouseLeave = (itemKey) => {
    startCollapsedLabelClose(itemKey, false);
  };

  const handleCollapsedIconClick = (itemKey) => {
    startCollapsedLabelClose(itemKey, true);
  };

  const runAfterCollapsedLabelClose = (itemKey, callback) => {
    handleCollapsedIconClick(itemKey);

    if (labelCloseTimerRef.current) {
      window.clearTimeout(labelCloseTimerRef.current);
    }

    labelCloseTimerRef.current = window.setTimeout(() => {
      callback?.();
    }, LABEL_ANIMATION_MS);
  };

  const shouldShowCollapsedLabel = (itemKey) =>
    isCollapsed && !isMobile && hoveredItemKey === itemKey && lockedClosedItemKey !== itemKey;

  const handleSubMenuAction = (parentItemKey) => {
    if (!isMobile) {
      sidebar?.setOpen?.(true);
      setOpenItems((current) => ({ ...current, [parentItemKey]: true }));
    } else {
      handleMobileMenuClick();
    }
  };

  return (
    <div className="relative z-[89] flex flex-col gap-1">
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
                    <SidebarMenuItem>
                      {isCollapsed ? (
                        <SidebarMenuButton
                          type="button"
                          aria-label={item.title}
                          isActive={isActive}
                          onMouseEnter={() => handleCollapsedIconMouseEnter(itemKey)}
                          onMouseLeave={() => handleCollapsedIconMouseLeave(itemKey)}
                          onClick={() => {
                            runAfterCollapsedLabelClose(itemKey, () => {
                              sidebar.setOpen?.(true);
                              setOpenItems((current) => ({ ...current, [itemKey]: true }));
                            });
                          }}
                          className={cn(
                            'justify-start border border-transparent transition-all duration-200 ease-out',
                            'hover:border-sidebar-border hover:bg-sidebar',
                            'group-data-[collapsible=icon]:!w-auto group-data-[collapsible=icon]:pr-3'
                          )}
                        >
                          {icon}
                          {!isMobile && (
                            <span
                              style={{
                                transition: LABEL_TRANSITION,
                              }}
                              className={cn(
                                'inline-block text-xs whitespace-nowrap overflow-hidden',
                                'transition-all ease-linear',
                                shouldShowCollapsedLabel(itemKey)
                                  ? 'ml-2 opacity-100 max-w-[9rem] translate-x-0'
                                  : 'ml-[-8px] opacity-0 max-w-0 -translate-x-1 pointer-events-none'
                              )}
                            >
                              {item.title}
                            </span>
                          )}
                        </SidebarMenuButton>
                      ) : (
                        <>
                          <SidebarMenuButton asChild isActive={isActive}>
                            <Link
                              to={item.url}
                              onClick={(event) => {
                                if (isMobile && !isOpen) {
                                  event.preventDefault();
                                  setOpenItems((current) => ({ ...current, [itemKey]: true }));
                                  return;
                                }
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
                              const isSubExternal = Boolean(subItem.external);
                              return (
                                <SidebarMenuSubItem key={subItem.title}>
                                  <SidebarMenuSubButton asChild isActive={subIsActive}>
                                    {isSubExternal ? (
                                      <Link
                                        to={subItem.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={() => {
                                          handleSubMenuAction(itemKey);
                                        }}
                                      >
                                        <span>{subItem.title}</span>
                                      </Link>
                                    ) : (
                                      <Link
                                        to={subItem.url}
                                        onClick={() => {
                                          handleSubMenuAction(itemKey);
                                        }}
                                      >
                                        <span>{subItem.title}</span>
                                      </Link>
                                    )}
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

              return (
                <SidebarMenuItem key={item.title}>
                  {isCollapsed ? (
                    <SidebarMenuButton
                      type="button"
                      isActive={isActive}
                      aria-label={item.title}
                      onMouseEnter={() => handleCollapsedIconMouseEnter(itemKey)}
                      onMouseLeave={() => handleCollapsedIconMouseLeave(itemKey)}
                      onClick={() => {
                        if (isExternal) {
                          handleCollapsedIconClick(itemKey);
                          window.open(item.url, '_blank', 'noopener,noreferrer');
                        } else {
                          runAfterCollapsedLabelClose(itemKey, () => {
                            navigate(item.url);
                            handleMobileMenuClick();
                          });
                          return;
                        }
                        handleMobileMenuClick();
                      }}
                      className={cn(
                        'justify-start border border-transparent transition-all duration-200 ease-out',
                        'hover:border-sidebar-border hover:bg-sidebar',
                        'group-data-[collapsible=icon]:!w-auto group-data-[collapsible=icon]:pr-3'
                      )}
                    >
                      {icon}
                      {!isMobile && (
                        <span
                          style={{
                            transition: LABEL_TRANSITION,
                          }}
                          className={cn(
                            'inline-block text-xs whitespace-nowrap overflow-hidden',
                            'transition-all ease-linear',
                            shouldShowCollapsedLabel(itemKey)
                              ? 'ml-2 opacity-100 max-w-[9rem] translate-x-0'
                              : 'ml-[-8px] opacity-0 max-w-0 -translate-x-1 pointer-events-none'
                          )}
                        >
                          {item.title}
                        </span>
                      )}
                    </SidebarMenuButton>
                  ) : (
                    <SidebarMenuButton asChild isActive={isActive}>
                      {isExternal ? (
                        <Link to={item.url} target="_blank" rel="noopener noreferrer">
                          {icon}
                          {showLabels && <span>{item.title}</span>}
                        </Link>
                      ) : (
                        <Link
                          to={item.url}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={handleMobileMenuClick}
                        >
                          {icon}
                          {showLabels && <span>{item.title}</span>}
                        </Link>
                      )}
                    </SidebarMenuButton>
                  )}
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </div>
  );
}
