import { useEffect } from 'react';

export function useClickOutsideEditing(id, isEditing, setIsEditing) {
  // Click-outside handler to stop editing
  useEffect(() => {
    if (!isEditing) return;

    const handleClickOutside = (event) => {
      const element = document.getElementById(id); // use name as id for simplicity; ensure this matches the Textarea's id
      if (element && !element.contains(event.target)) {
        setIsEditing(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEditing, id, setIsEditing]);
}
