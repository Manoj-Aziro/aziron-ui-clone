import PropTypes from 'prop-types';

import { propsOf, str } from './helpers';

export function ModalRenderer({ children }) {
  return <div className="rounded-md border border-border bg-card p-3 shadow-sm">{children}</div>;
}

export const DrawerRenderer = ModalRenderer;
export const PopoverRenderer = ModalRenderer;
export const TooltipRenderer = ModalRenderer;
export const ToastRenderer = ModalRenderer;

export function AlertRenderer({ element }) {
  const props = propsOf(element);
  return (
    <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
      {str(props.text || props.message || props.content)}
    </div>
  );
}

ModalRenderer.propTypes = {
  children: PropTypes.node,
};

AlertRenderer.propTypes = {
  element: PropTypes.shape({
    props: PropTypes.shape({
      text: PropTypes.any,
      message: PropTypes.any,
      content: PropTypes.any,
    }),
  }),
};
