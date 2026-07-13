import PropTypes from 'prop-types';
import { NavLink } from 'react-router-dom';

export default function ProfileTabsBar({
  isInsurance,
  t,
  insuranceNavLink = '/profile/insurance',
}) {
  const baseTriggerClasses =
    'relative rounded-none border-b-2 border-transparent px-5 py-3.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground';

  const activeClasses = 'border-primary text-primary';

  return (
    <div className="relative z-10 flex w-full items-center justify-between border-b border-border bg-card">
      <div
        className={`flex w-full items-center justify-between transition-all duration-300 ease-in-out ${
          isInsurance ? 'px-4 sm:px-6 lg:px-8' : 'pl-28 pr-6 sm:pl-32 sm:pr-8 lg:pr-10'
        }`}
      >
        <nav className="flex h-auto gap-0 overflow-x-auto rounded-none border-0 bg-transparent p-0">
          <NavLink
            to="/profile"
            end
            className={({ isActive }) => `${baseTriggerClasses} ${isActive ? activeClasses : ''}`}
          >
            {t('profile:tabs.overview', 'Overview')}
          </NavLink>
          <NavLink
            to={insuranceNavLink}
            className={({ isActive }) => `${baseTriggerClasses} ${isActive ? activeClasses : ''}`}
          >
            {t('profile:tabs.insurance', 'Insurance')}
          </NavLink>
        </nav>
      </div>
    </div>
  );
}

ProfileTabsBar.propTypes = {
  isInsurance: PropTypes.bool,
  t: PropTypes.func.isRequired,
  insuranceNavLink: PropTypes.string,
};
