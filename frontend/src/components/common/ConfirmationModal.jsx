import React from "react";
// import "../../styles/common/ConfirmationModal.css";

const ConfirmationModal = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = "Confirm",
    cancelText = "Cancel",
}) => {
    if (!isOpen) {
        return null;
    }

    return (
        <div className="confirmation-modal-overlay" onClick={onClose}>
            <div className="confirmation-modal" onClick={(e) => e.stopPropagation()}>
                <h3 className="confirmation-modal-title">{title}</h3>
                <p className="confirmation-modal-message">{message}</p>
                <div className="confirmation-modal-actions">
                    <button onClick={onClose} className="confirmation-modal-btn cancel-btn">
                        {cancelText}
                    </button>
                    <button onClick={onConfirm} className="confirmation-modal-btn confirm-btn">
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmationModal;