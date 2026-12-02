import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FileDropzone } from '../components/shared/FileDropzone';
import { MAX_ATTACHMENT_SIZE_BYTES } from '../validators/validators';

describe('FileDropzone', () => {
  it('advertises the same 2MB limit and webp support as the backend', () => {
    render(<FileDropzone files={[]} onChange={vi.fn()} />);
    const input = document.querySelector('input[type="file"]');
    expect(input.getAttribute('accept')).toContain('image/webp');
    expect(screen.getByText(/2\.0 MB each/)).toBeInTheDocument();
  });

  it('accepts a webp file through the shared validator', () => {
    const onChange = vi.fn();
    render(<FileDropzone files={[]} onChange={onChange} />);
    const file = new File(['RIFFxxxxWEBP'], 'photo.webp', { type: 'image/webp' });
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
    expect(onChange).toHaveBeenCalledWith([file]);
  });

  it('rejects a 2MB+ file that the backend multer would reject', () => {
    const onChange = vi.fn();
    render(<FileDropzone files={[]} onChange={onChange} />);
    const oversized = new File(['a'], 'giant.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: MAX_ATTACHMENT_SIZE_BYTES + 1 });
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [oversized] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds the maximum allowable file size/i);
  });
});
