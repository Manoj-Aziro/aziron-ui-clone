import { Outlet } from 'react-router-dom';
import InsuranceHeader from './InsuranceHeader';

export default function InsuranceLayout() {
  return (
    <section className="p-2 lg:px-44 lg:pt-4">
      <header>
        <InsuranceHeader />
      </header>

      <main className="mt-4">
        <Outlet />
      </main>
    </section>
  );
}
