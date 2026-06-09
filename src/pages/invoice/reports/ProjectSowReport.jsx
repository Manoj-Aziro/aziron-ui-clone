import ContractExpirationReport from '@/components/invoice/reports/ContractExpirationReport';

export default function ProjectSowReport() {
  return (
    <ContractExpirationReport
      reportType="project"
      title="Project SOW Report"
      description="Track active projects by SOW end date with customer context to avoid delivery interruptions."
    />
  );
}
