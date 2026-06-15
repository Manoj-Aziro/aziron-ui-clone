import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';

import PolicyPreviewSheet from '@/components/profile/PolicyPreviewSheet';

export default function ProfileInsurance() {
  const navigate = useNavigate();
  const [policyOpen, setPolicyOpen] = useState(false);

  const handleProceed = () => {
    setPolicyOpen(false);
    navigate('/profile/insurance/enrollment');
  };

  return (
    <>
      <Outlet context={{ setPolicyOpen }} />
      <PolicyPreviewSheet
        policyOpen={policyOpen}
        setPolicyOpen={setPolicyOpen}
        handleProceed={handleProceed}
      />
    </>
  );
}
