import React, { ImgHTMLAttributes, forwardRef } from 'react';
import classNames from 'classnames';
import { MediaImg } from './MediaImg';
import * as css from './media.css';

export const Image = forwardRef<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>>(
  ({ className, alt, ...props }, ref) => (
    <MediaImg className={classNames(css.Image, className)} alt={alt} {...props} ref={ref} />
  )
);
