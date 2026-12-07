function Flaticon({ name, className = "" }) {
  return (
    <i
      className={`fi fi-rr-${name} inline-flex items-center justify-center leading-none ${className}`}
      aria-hidden="true"
    />
  );
}

export default Flaticon;
