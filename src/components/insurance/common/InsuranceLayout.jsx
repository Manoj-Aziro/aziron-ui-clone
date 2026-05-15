import { Outlet } from 'react-router-dom';
import InsuranceHeader from './InsuranceHeader';

export default function InsuranceLayout() {
  return (
    <section>
      <header>
        <InsuranceHeader />
      </header>

      <main className="max-w-[1280px] mx-auto px-6 pt-5 pb-8">
        <Outlet />
      </main>
    </section>
  );
}
