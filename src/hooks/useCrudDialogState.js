import { useCallback, useState } from 'react';

export function useCrudDialogState() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  const openCreate = useCallback(() => {
    setIsEditMode(false);
    setSelectedItem(null);
    setIsDialogOpen(true);
  }, []);

  const openEdit = useCallback((item) => {
    setIsEditMode(true);
    setSelectedItem(item);
    setIsDialogOpen(true);
  }, []);

  const openDelete = useCallback((item) => {
    setItemToDelete(item);
    setDeleteDialogOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    setIsDialogOpen(false);
  }, []);

  const closeDelete = useCallback(() => {
    setDeleteDialogOpen(false);
  }, []);

  return {
    isDialogOpen,
    isEditMode,
    selectedItem,
    deleteDialogOpen,
    itemToDelete,
    openCreate,
    openEdit,
    openDelete,
    closeDialog,
    closeDelete,
    setIsDialogOpen,
    setDeleteDialogOpen,
    setSelectedItem,
    setItemToDelete,
    setIsEditMode,
  };
}
