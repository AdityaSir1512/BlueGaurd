export const BlueFusionLogo = ({ size = 64 }: { size?: number }) => {
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: 'linear-gradient(145deg, #00ccff 0%, #075da6 100%)',
        borderRadius: `${Math.round(size * 0.22)}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        boxShadow: '0 8px 20px rgba(13, 113, 140, 0.24)',
        overflow: 'hidden'
      }}
    >
      <svg
        width={size * 0.52}
        height={size * 0.52}
        viewBox="0 0 32 32"
        fill="none"
        aria-label="BlueGuard"
      >
        <path d="M8 7.5V24.5" stroke="white" strokeWidth="3" strokeLinecap="round" />
        <path d="M8 8H17C21 8 23 10 23 13C23 16 20.5 17.5 17 17.5H8" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 17.5H18C22 17.5 24.5 19.5 24.5 22.5C24.5 25 22 27 18 27H8" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
};