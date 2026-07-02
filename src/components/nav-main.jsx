import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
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
import DashboardConvHistory from './dashboard/dashboard-conv-history';
import { LABEL_ANIMATION_MS, LABEL_TRANSITION } from '@/constants';

const normalizeNavGroups = (items) => {
  const hasGroupedStructure = Array.isArray(items) && Array.isArray(items[0]?.items);
  return hasGroupedStructure ? items : [{ items: Array.isArray(items) ? items : [] }];
};

const normalizePath = (path) => path.replace(/\/$/, '');

const isItemPathActive = (item, currentPath) => {
  if (typeof item.isActive === 'boolean') return item.isActive;
  if (
    Array.isArray(item.items) &&
    item.items.some((subItem) => isItemPathActive(subItem, currentPath))
  ) {
    return true;
  }
  if (typeof item.url !== 'string') return false;

  const itemPath = normalizePath(item.url.split('?')[0]);
  if (!itemPath) return false;
  if (item.exact) return currentPath === itemPath;

  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
};

const renderNavIcon = (item) => {
  if (!item.icon) return null;
  if (typeof item.icon === 'string') {
    return <img src={item.icon} alt="" className="h-4 w-4" />;
  }
  const Icon = item.icon;
  return <Icon />;
};

const getGroupSpacingClass = (showLabels, group, index) => {
  if (!showLabels) return null;
  if (group.label === 'PLATFORM') return 'mt-2';
  if (index > 0) return 'mt-2';
  return null;
};

const getItemOpenState = (openItems, itemKey, isActive) =>
  Object.hasOwn(openItems, itemKey) ? openItems[itemKey] : isActive;

const navItemShape = {
  exact: PropTypes.bool,
  external: PropTypes.bool,
  icon: PropTypes.oneOfType([PropTypes.string, PropTypes.elementType]),
  isActive: PropTypes.bool,
  title: PropTypes.node,
  type: PropTypes.string,
  url: PropTypes.string,
};

navItemShape.items = PropTypes.arrayOf(PropTypes.shape(navItemShape));

const navGroupShape = {
  label: PropTypes.node,
  items: PropTypes.arrayOf(PropTypes.shape(navItemShape)),
};

export function NavMain({ items }) {
  const normalizedGroups = normalizeNavGroups(items);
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

  const currentPath = normalizePath(location.pathname);
  const isPathActive = (item) => isItemPathActive(item, currentPath);

  const [openItems, setOpenItems] = useState({});
  const [hoveredItemKey, setHoveredItemKey] = useState(null);
  const [lockedClosedItemKey, setLockedClosedItemKey] = useState(null);
  const labelCloseTimerRef = useRef(null);
  const labelUnlockTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (labelCloseTimerRef.current) {
        globalThis.clearTimeout(labelCloseTimerRef.current);
      }
      if (labelUnlockTimerRef.current) {
        globalThis.clearTimeout(labelUnlockTimerRef.current);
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
      labelUnlockTimerRef.current = globalThis.setTimeout(() => {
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
      globalThis.clearTimeout(labelCloseTimerRef.current);
    }

    labelCloseTimerRef.current = globalThis.setTimeout(() => {
      callback?.();
    }, LABEL_ANIMATION_MS);
  };

  const shouldShowCollapsedLabel = (itemKey) =>
    isCollapsed && !isMobile && hoveredItemKey === itemKey && lockedClosedItemKey !== itemKey;

  const setItemOpen = (itemKey, nextOpen) => {
    setOpenItems((current) => ({ ...current, [itemKey]: nextOpen }));
  };

  const openItem = (itemKey) => setItemOpen(itemKey, true);

  const openItemAfterCollapsedLabelClose = (itemKey) => {
    runAfterCollapsedLabelClose(itemKey, () => {
      sidebar.setOpen?.(true);
      openItem(itemKey);
    });
  };

  const handleParentLinkClick = (event, itemKey, isOpen) => {
    if (isMobile && !isOpen) {
      event.preventDefault();
      openItem(itemKey);
      return;
    }
    openItem(itemKey);
    handleMobileMenuClick();
  };

  const handleCollapsedLeafClick = (item) => {
    const itemKey = item.url || item.title;
    if (item.external) {
      handleCollapsedIconClick(itemKey);
      window.open(item.url, '_blank', 'noopener,noreferrer');
      handleMobileMenuClick();
      return;
    }

    runAfterCollapsedLabelClose(itemKey, () => {
      navigate(item.url);
      handleMobileMenuClick();
    });
  };

  const renderSubMenuItem = (subItem, itemKey) => {
    const subIsActive = isPathActive(subItem);
    const isSubExternal = Boolean(subItem.external);
    const SubIcon = subItem.icon;
    const linkProps = isSubExternal
      ? { to: subItem.url, target: '_blank', rel: 'noopener noreferrer' }
      : { to: subItem.url };

    return (
      <SidebarMenuSubItem key={subItem.title}>
        <SidebarMenuSubButton asChild isActive={subIsActive}>
          <Link {...linkProps} onClick={() => handleSubMenuAction(itemKey)}>
            {SubIcon ? <SubIcon className="h-4 w-4 shrink-0" /> : null}
            <span>{subItem.title}</span>
          </Link>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    );
  };

  const handleSubMenuAction = (parentItemKey) => {
    if (isMobile) {
      handleMobileMenuClick();
    }
  };

  return (
    <div className="relative z-29 flex flex-col gap-1">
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

              if (item.type === 'dashboard-conv-history') {
                return (
                  <SidebarMenuItem key="dashboard-conv-history">
                    <DashboardConvHistory />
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

              const icon = renderNavIcon(item);

              if (hasSubItems) {
                return (
                  <Collapsible
                    key={item.title}
                    asChild
                    open={isOpen}
                    onOpenChange={(nextOpen) => setItemOpen(itemKey, nextOpen)}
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
                          onClick={() => openItemAfterCollapsedLabelClose(itemKey)}
                          className={cn(
                            'justify-start border border-transparent transition-all duration-200 ease-out',
                            'hover:border-sidebar-border hover:bg-sidebar',
                            'group-data-[collapsible=icon]:!w-auto'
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
                              onClick={(event) => handleParentLinkClick(event, itemKey, isOpen)}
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
              {item.items.map((subItem) => renderSubMenuItem(subItem, itemKey))}
            </SidebarMenuSub>
          </CollapsibleContent>
        )}
      </SidebarMenuItem>
    </Collapsible>
  );

  const renderLeafMenuItem = (item, itemKey, isActive, icon) => (
    <SidebarMenuItem key={item.title}>
      {isCollapsed ? (
        <SidebarMenuButton
          type="button"
          isActive={isActive}
          aria-label={item.title}
          onMouseEnter={() => handleCollapsedIconMouseEnter(itemKey)}
          onMouseLeave={() => handleCollapsedIconMouseLeave(itemKey)}
          onClick={() => handleCollapsedLeafClick(item)}
          className={cn(
            'justify-start border border-transparent transition-all duration-200 ease-out',
            'hover:border-sidebar-border hover:bg-sidebar',
            'group-data-[collapsible=icon]:!w-auto'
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
          {item.external ? (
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

  const renderMenuItem = (item) => {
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
    const isOpen = getItemOpenState(openItems, itemKey, isActive);
    const icon = renderNavIcon(item);

    if (hasSubItems) {
      return renderParentMenuItem(item, itemKey, isActive, isOpen, icon);
    }

    return renderLeafMenuItem(item, itemKey, isActive, icon);
  };

  return (
    <div className="relative z-29 flex flex-col gap-1">
      {normalizedGroups.map((group, index) => (
        <SidebarGroup
          key={group.label ?? index}
          className={cn(
            'p-0',
            isCollapsed && 'pt-3',
            getGroupSpacingClass(showLabels, group, index)
          )}
        >
          {showLabels && group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}

          <SidebarMenu>{(group.items ?? []).map(renderMenuItem)}</SidebarMenu>
        </SidebarGroup>
      ))}
    </div>
  );
}

NavMain.propTypes = {
  items: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.shape(navItemShape)),
    PropTypes.arrayOf(PropTypes.shape(navGroupShape)),
  ]),
};
