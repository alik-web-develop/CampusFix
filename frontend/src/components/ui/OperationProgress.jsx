import { CheckCircle2, LoaderCircle } from 'lucide-react'

import { ProgressBar } from './ProgressBar'

export function OperationProgress({
  stage,
  completed = 0,
  total = 0,
  current = 0,
  waiting = false,
  retry = false,
  completionText = 'Ticket and selected attachments are saved. Opening ticket details…',
}) {
  const stageTitle = {
    creating: 'Creating ticket',
    uploading: 'Uploading attachments',
    completed: 'Completed',
  }[stage]

  let detail = 'Saving ticket details…'
  if (stage === 'uploading') {
    detail = waiting
      ? retry ? `Retrying image ${current} of ${total}` : `Uploading image ${current} of ${total}`
      : `${completed} of ${total} images uploaded`
  } else if (stage === 'completed') {
    detail = completionText
  }

  return (
    <section
      className={`operation-progress operation-progress--${stage}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="operation-progress__heading">
        {stage === 'completed'
          ? <CheckCircle2 size={19} aria-hidden="true" />
          : <LoaderCircle size={18} className="cf-spin" aria-hidden="true" />}
        <h3>{stageTitle}</h3>
      </div>
      <p className="operation-progress__detail">{detail}</p>
      {stage === 'uploading' && (
        <ProgressBar
          value={completed}
          max={total}
          label={`${completed} of ${total} images uploaded`}
        />
      )}
      {waiting && (
        <ProgressBar
          label={stage === 'creating' ? 'Waiting for ticket creation' : 'Waiting for image upload'}
        />
      )}
    </section>
  )
}
