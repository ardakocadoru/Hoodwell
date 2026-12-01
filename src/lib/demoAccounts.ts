import type { NeighbourhoodId } from './neighbourhoods';
import type { StaffGrant } from './types';

// Demo hesapları. Supabase'e scripts/seed-demo.mjs ile aynı bilgilerle yüklenir.
export const DEMO_PASSWORD = 'hoodwell-demo';

export type DemoAccount = {
  id: string;
  email: string;
  fullName: string;
  neighbourhoodId: NeighbourhoodId;
  grants: StaffGrant[];
};

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: '6f1c2a4e-0001-4a8a-9d1e-000000000001',
    email: 'sakin@hoodwell.test',
    fullName: 'Elif Yılmaz',
    neighbourhoodId: 'istinye',
    grants: [],
  },
  {
    id: '6f1c2a4e-0002-4a8a-9d1e-000000000002',
    email: 'sorun@hoodwell.test',
    fullName: 'Selin Arslan',
    neighbourhoodId: 'istinye',
    grants: [
      { role: 'problem_manager', neighbourhoodId: 'istinye' },
      { role: 'problem_manager', neighbourhoodId: 'emirgan' },
      { role: 'problem_manager', neighbourhoodId: 'pinar' },
      { role: 'problem_manager', neighbourhoodId: 'resitpasa' },
    ],
  },
  {
    id: '6f1c2a4e-0003-4a8a-9d1e-000000000003',
    email: 'kesinti@hoodwell.test',
    fullName: 'Murat Kaya',
    neighbourhoodId: 'emirgan',
    grants: [
      { role: 'outage_manager', neighbourhoodId: 'istinye' },
      { role: 'outage_manager', neighbourhoodId: 'emirgan' },
    ],
  },
  {
    id: '6f1c2a4e-0004-4a8a-9d1e-000000000004',
    email: 'emirgan@hoodwell.test',
    fullName: 'Can Demir',
    neighbourhoodId: 'emirgan',
    grants: [],
  },
  {
    id: '6f1c2a4e-0005-4a8a-9d1e-000000000005',
    email: 'kontrol@hoodwell.test',
    fullName: 'Deniz Aydın',
    neighbourhoodId: 'istinye',
    grants: [
      { role: 'problem_reviewer', neighbourhoodId: 'istinye' },
      { role: 'problem_reviewer', neighbourhoodId: 'emirgan' },
      { role: 'problem_reviewer', neighbourhoodId: 'pinar' },
      { role: 'problem_reviewer', neighbourhoodId: 'resitpasa' },
    ],
  },
];
