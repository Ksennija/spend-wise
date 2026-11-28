import styles from "./ErrorMessage.module.scss";

type ErrorMessageProps = {
  message: string;
  onRetry?: () => void; // shows a Retry button under the message
};

// The error of a page that could not load its data: the message in a red box, announced to
// screen readers, and a Retry button under it when the page can try again. Every page shows its
// errors this way.
export default function ErrorMessage({ message, onRetry }: ErrorMessageProps) {
  return (
    <>
      <p role="alert" className={styles.message}>
        {message}
      </p>
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Retry
        </button>
      )}
    </>
  );
}
