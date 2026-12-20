package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.AppException;

import org.springframework.http.HttpStatus;

/** Error raised when loading pull requests for the active connection fails. */
public class ReviewException extends AppException {

    private static final long serialVersionUID = 1L;

    ReviewException(HttpStatus status, String code, String message) {
        super(status, code, message);
    }
}
