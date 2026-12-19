import { Suspense } from 'react';
import { Modal } from '../components/ui/Modal';

/**
 * When `noHeader` is true, renders children directly without a default header -
 * the caller provides the full modal layout including its own header.
 *
 * Children sit in a Suspense boundary inside the modal (inside its portal), so
 * a lazy settings panel (see `lazyPanel`) fills in an already visible shell
 * and a suspension never crosses the portal.
 */
export const BaseSettingsModal = ({ title = 'Settings', onClose, children, width = 'w-80', noHeader = false }) => {
  if (noHeader) {
    return (
      <Modal onClose={onClose} className={`${width} flex flex-col overflow-hidden`} ariaLabel={title}>
        <Suspense fallback={null}>{children}</Suspense>
      </Modal>
    );
  }
  return (
    <Modal title={title} onClose={onClose} className={width}>
      <Suspense fallback={null}>{children}</Suspense>
    </Modal>
  );
};
