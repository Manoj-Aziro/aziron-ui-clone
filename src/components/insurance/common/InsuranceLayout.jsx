import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import InsuranceHeader from './InsuranceHeader';
import Container from './Container';
import Layout from '@/components/layout';

export default function InsuranceLayout() {
  const [filterMode, setFilterMode] = useState('batch');
  const [activeBatch, setActiveBatch] = useState('batch_1');
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [fromDate, setFromDate] = useState(new Date('2026-04-01'));
  const [toDate, setToDate] = useState(new Date('2026-05-18'));

  return (
    <Layout>
      <Container>
        <header>
          <InsuranceHeader
            filterMode={filterMode}
            setFilterMode={setFilterMode}
            activeBatch={activeBatch}
            setActiveBatch={setActiveBatch}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
            fromDate={fromDate}
            setFromDate={setFromDate}
            toDate={toDate}
            setToDate={setToDate}
          />
        </header>

        <main className="mt-4">
          <Outlet context={{ filterMode, activeBatch, selectedMonth, fromDate, toDate }} />
        </main>
      </Container>
    </Layout>
  );
}
