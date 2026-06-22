export const mergePagination = (currentPagination, nextPagination = {}) => ({
  ...currentPagination,
  ...nextPagination,
});

export const setPaginationReducer = (state, action, key = 'pagination') => {
  state[key] = mergePagination(state[key], action.payload);
};

export const setPageReducer = (state, action, key = 'pagination') => {
  state[key].page = action.payload;
};

export const setPageSizeReducer = (state, action, key = 'pagination') => {
  state[key].limit = action.payload;
  state[key].page = 1;
};
