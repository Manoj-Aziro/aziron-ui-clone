import { useTranslation } from 'react-i18next';

import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { SkillBulkUploadDialog } from '@/components/skills/SkillBulkUploadDialog';
import { SkillsListView } from '@/components/skills/SkillsListView';
import { useSkillsPage } from '@/components/skills/hooks/useSkillsPage';

export default function Skills() {
  const { t } = useTranslation('skills');
  const skillsPage = useSkillsPage();

  return (
    <>
      <SkillsListView
        loading={skillsPage.loading}
        error={skillsPage.error}
        hasSkills={skillsPage.hasSkills}
        filteredSkills={skillsPage.filteredSkills}
        counts={skillsPage.counts}
        searchQuery={skillsPage.searchQuery}
        setSearchQuery={skillsPage.setSearchQuery}
        statFilter={skillsPage.statFilter}
        setStatFilter={skillsPage.setStatFilter}
        metadata={skillsPage.metadata}
        pageIndex={skillsPage.pageIndex}
        pageSize={skillsPage.pageSize}
        pageSizeOptions={skillsPage.pageSizeOptions}
        canGoPrevious={skillsPage.canGoPrevious}
        canGoNext={skillsPage.canGoNext}
        setPageIndex={skillsPage.setPageIndex}
        setPageSize={skillsPage.setPageSize}
        onBulkUpload={skillsPage.onBulkUpload}
        onBulkDeleteSelected={skillsPage.openBulkDelete}
        onClearSelection={skillsPage.clearSkillSelection}
        onCreateSkill={skillsPage.onCreateSkill}
        onEditSkill={skillsPage.onEditSkill}
        onDeleteSkill={skillsPage.setPendingDelete}
        onToggleSkillSelection={skillsPage.toggleSkillSelection}
        onToggleVisibleSelection={skillsPage.toggleVisibleSkillSelection}
        selectedSkillIds={skillsPage.selectedSkillIds}
        selectedSkillsCount={skillsPage.selectedSkillsCount}
        allVisibleSelected={skillsPage.allVisibleSelected}
        visibleSelectableCount={skillsPage.visibleSelectableCount}
        bulkDeleting={skillsPage.bulkDeleting}
      />

      <SkillBulkUploadDialog {...skillsPage.bulkUpload} />

      <ConfirmDialog
        open={Boolean(skillsPage.pendingDelete)}
        onClose={(open) => {
          if (!open && !skillsPage.deleting) {
            skillsPage.setPendingDelete(null);
          }
        }}
        onConfirm={skillsPage.confirmDelete}
        title={t('card.deleteTitle', {
          name: skillsPage.pendingDelete?.name || t('card.untitled'),
        })}
        description={t('card.deleteDescription')}
        confirmText={t('card.deleteConfirm')}
        loading={skillsPage.deleting}
      />

      <ConfirmDialog
        open={skillsPage.bulkDeleteOpen}
        onClose={(open) => {
          if (!open && !skillsPage.bulkDeleting) {
            skillsPage.setBulkDeleteOpen(false);
          }
        }}
        onConfirm={skillsPage.confirmBulkDelete}
        title={t('bulkDelete.title', { count: skillsPage.selectedSkillsCount })}
        description={t('bulkDelete.description', { count: skillsPage.selectedSkillsCount })}
        confirmText={t('bulkDelete.confirm')}
        loading={skillsPage.bulkDeleting}
        size="md"
      />
    </>
  );
}
