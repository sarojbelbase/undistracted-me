/**
 * FormDialog: the shared StepDialog with the old one-page props. New dialogs use
 * StepDialog itself.
 */
import { StepDialog } from '../../ui/StepDialog';

export const FormDialog = ({ submitDisabled = false, onSubmit, cancel: _cancel, form: _form, width: _width, ...rest }) => (
  <StepDialog {...rest} onSubmit={onSubmit} valid={!submitDisabled} />
);
