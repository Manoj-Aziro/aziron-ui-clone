import PropTypes from 'prop-types';
import { FlowPublishDialog } from './FlowPublishDialog';
import { FlowUnpublishDialog } from './FlowUnpublishDialog';

export function PublishDialogs({
  flow,
  versionLabel,
  publishOpen,
  setPublishOpen,
  unpublishOpen,
  setUnpublishOpen,
  publishBusy,
  setPublishBusy,
  onPublishFlow,
  onUnpublishFlow,
}) {
  return (
    <>
      <FlowPublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        flowName={flow?.name}
        versionLabel={versionLabel}
        busy={publishBusy}
        onConfirm={async () => {
          setPublishBusy(true);
          try {
            await onPublishFlow?.();
            setPublishOpen(false);
          } finally {
            setPublishBusy(false);
          }
        }}
      />

      <FlowUnpublishDialog
        open={unpublishOpen}
        onOpenChange={setUnpublishOpen}
        flowName={flow?.name}
        busy={publishBusy}
        onConfirm={async () => {
          setPublishBusy(true);
          try {
            await onUnpublishFlow?.();
            setUnpublishOpen(false);
          } finally {
            setPublishBusy(false);
          }
        }}
      />
    </>
  );
}

PublishDialogs.propTypes = {
  flow: PropTypes.shape({
    name: PropTypes.string,
  }),
  onPublishFlow: PropTypes.func,
  onUnpublishFlow: PropTypes.func,
  publishBusy: PropTypes.bool.isRequired,
  publishOpen: PropTypes.bool.isRequired,
  setPublishBusy: PropTypes.func.isRequired,
  setPublishOpen: PropTypes.func.isRequired,
  setUnpublishOpen: PropTypes.func.isRequired,
  unpublishOpen: PropTypes.bool.isRequired,
  versionLabel: PropTypes.string,
};
