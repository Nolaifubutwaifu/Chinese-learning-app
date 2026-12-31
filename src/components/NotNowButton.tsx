export function NotNowButton({
  onClick,
  disabled = false,
}: {
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" className="btn btn-ghost" onClick={onClick} disabled={disabled}>
      Not now
    </button>
  )
}
