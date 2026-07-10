import { useState } from 'react';
import { Outlet } from 'react-router-dom';

export default function ProfileInsurance() {
  const [policyOpen, setPolicyOpen] = useState(false);

  return <Outlet context={{ setPolicyOpen }} />;
}
