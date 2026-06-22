import { setResourcesData, toggleInitialPage } from '@/redux/slices/kHubSlice';
import { getVectorDatabases } from '@/services/apiService';

export async function getVecDbOrDispatch(dispatch) {
  const {
    data: { data },
  } = await getVectorDatabases();
  dispatch(toggleInitialPage(data.length === 0));
  dispatch(setResourcesData(data));
  return data;
}
