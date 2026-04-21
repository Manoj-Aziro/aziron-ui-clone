import ContractExpirationReport from '@/components/invoice/reports/ContractExpirationReport';

export default function ProjectMsaReport() {
  return (
    <ContractExpirationReport
      reportType="project"
      title="Project MSA Report"
      description="Track active projects by SOW end date with customer context to avoid delivery interruptions."
    />
  );
}
