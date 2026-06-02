import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import {
  fetchActivePolicyDetails,
  fetchEnrollmentPrefill,
  fetchPendingEnrollmentStatus,
  transformPremiumData,
} from '@/services/insuranceGmiService';

export const fetchPolicyDetails = createAsyncThunk(
  'insuranceGmi/fetchPolicyDetails',
  async () => {
    const response = await fetchActivePolicyDetails();
    return transformPremiumData(response.data || response);
  }
);

export const fetchEnrollmentPrefillData = createAsyncThunk(
  'insuranceGmi/fetchEnrollmentPrefill',
  async () => {
    const response = await fetchEnrollmentPrefill();
    return response?.data || response;
  }
);

export const fetchPendingStatus = createAsyncThunk(
  'insuranceGmi/fetchPendingStatus',
  async () => {
    const response = await fetchPendingEnrollmentStatus();
    return response?.data || response;
  }
);

const insuranceGmiSlice = createSlice({
  name: 'insuranceGmi',
  initialState: {
    policyDetails: null,
    isPolicyLoading: false,
    policyError: null,

    enrollmentPrefill: null,
    isPrefillLoading: false,
    prefillError: null,

    pendingStatus: null,
    isPendingStatusLoading: false,
    pendingStatusError: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPolicyDetails.pending, (state) => {
        state.isPolicyLoading = true;
        state.policyError = null;
      })
      .addCase(fetchPolicyDetails.fulfilled, (state, action) => {
        state.isPolicyLoading = false;
        state.policyDetails = action.payload;
      })
      .addCase(fetchPolicyDetails.rejected, (state, action) => {
        state.isPolicyLoading = false;
        state.policyError = action.error.message;
      })
      .addCase(fetchEnrollmentPrefillData.pending, (state) => {
        state.isPrefillLoading = true;
        state.prefillError = null;
      })
      .addCase(fetchEnrollmentPrefillData.fulfilled, (state, action) => {
        state.isPrefillLoading = false;
        state.enrollmentPrefill = action.payload;
      })
      .addCase(fetchEnrollmentPrefillData.rejected, (state, action) => {
        state.isPrefillLoading = false;
        state.prefillError = action.error.message;
      })
      .addCase(fetchPendingStatus.pending, (state) => {
        state.isPendingStatusLoading = true;
        state.pendingStatusError = null;
      })
      .addCase(fetchPendingStatus.fulfilled, (state, action) => {
        state.isPendingStatusLoading = false;
        state.pendingStatus = action.payload;
      })
      .addCase(fetchPendingStatus.rejected, (state, action) => {
        state.isPendingStatusLoading = false;
        state.pendingStatusError = action.error.message;
      });
  },
});

export default insuranceGmiSlice.reducer;
