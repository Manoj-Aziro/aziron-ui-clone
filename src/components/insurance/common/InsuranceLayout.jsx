import { Outlet } from 'react-router-dom';
import InsuranceHeader from './InsuranceHeader';
import Container from './Container';
import Layout from '@/components/layout';

export default function InsuranceLayout() {
  return (
    <Layout>
      <Container>
        <header>
          <InsuranceHeader />
        </header>

        <main className="mt-4">
          <Outlet />
        </main>
      </Container>
    </Layout>
  );
}
