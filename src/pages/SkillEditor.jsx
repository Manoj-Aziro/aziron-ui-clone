import { SkillEditorShell } from '@/components/skills/SkillEditorShell';
import { useSkillEditor } from '@/components/skills/hooks/useSkillEditor';

export default function SkillEditor() {
  const editor = useSkillEditor();

  return <SkillEditorShell editor={editor} />;
}
