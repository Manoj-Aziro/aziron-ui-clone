import PropTypes from 'prop-types';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { getInitials } from '@/utils/profile';

function UserPickerDropdown({ users = [], query = '', onSelect }) {
  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(query.toLowerCase()) ||
      u.email.toLowerCase().includes(query.toLowerCase())
  );

  if (filtered.length === 0) return null;

  return (
    <div
      className="bg-white border border-[#e2e8f0] rounded-[8px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.08)] overflow-y-auto"
      style={{ maxHeight: 260 }}
    >
      {filtered.map((user, idx) => (
        <button
          key={user.id}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(user);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[#f8fafc] text-left transition-colors ${
            idx !== 0 ? 'border-t border-[#f1f5f9]' : ''
          }`}
        >
          <Avatar className="h-[30px] w-[30px]">
            <AvatarImage src={user.avatar} alt={user.name} />

            <AvatarFallback
              className="text-xs font-medium text-white"
              style={{
                backgroundColor: user.color || '#64748b',
              }}
            >
              {getInitials({
                firstName: user?.firstName,
                lastName: user?.lastName,
                username: user?.name,
              })}
            </AvatarFallback>
          </Avatar>

          <div className="flex flex-col min-w-0 gap-0.5">
            <span className="text-sm font-medium text-[#0f172a] leading-5 truncate">
              {user.name}
            </span>

            <span className="text-xs text-[#64748b] leading-4 truncate">{user.email}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

UserPickerDropdown.propTypes = {
  users: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string,
      firstName: PropTypes.string,
      lastName: PropTypes.string,
      email: PropTypes.string.isRequired,
      color: PropTypes.string,
    })
  ),
  query: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
};

export default UserPickerDropdown;
