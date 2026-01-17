import React, { useState } from 'react';
import { Trash2, Plus, GripVertical, X } from 'lucide-react';
import './StageEditorModal.css';

interface Stage {
    id: string;
    name: string;
    description?: string;
    color: string;
}

interface StageEditorModalProps {
    isOpen: boolean;
    onClose: () => void;
    stages: Stage[];
    onSave: (stages: Stage[]) => void;
}

export const StageEditorModal: React.FC<StageEditorModalProps> = ({ isOpen, onClose, stages: initialStages, onSave }) => {
    const [stages, setStages] = useState<Stage[]>(initialStages);

    if (!isOpen) return null;

    const handleStageChange = (index: number, field: keyof Stage, value: string) => {
        const newStages = [...stages];
        newStages[index] = { ...newStages[index], [field]: value };
        setStages(newStages);
    };

    const handleAddStage = () => {
        const newId = `stage-${Date.now()}`;
        setStages([...stages, { id: newId, name: 'New Stage', color: '#cbd5e1', description: '' }]);
    };

    const handleDeleteStage = (index: number) => {
        // Prevent deleting all stages?
        if (stages.length <= 1) {
            alert("You must have at least one stage.");
            return;
        }
        const newStages = stages.filter((_, i) => i !== index);
        setStages(newStages);
    };

    const handleSave = () => {
        onSave(stages);
        onClose();
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content stage-editor-modal">
                <div className="modal-header">
                    <h2>Edit Board Stages</h2>
                    <button className="close-btn" onClick={onClose}><X size={20} /></button>
                </div>

                <div className="stages-editor-list">
                    {stages.map((stage, index) => (
                        <div key={stage.id} className="stage-edit-row">
                            <div className="stage-drag-handle"><GripVertical size={16} /></div>
                            <div className="stage-inputs">
                                <div className="input-group">
                                    <input
                                        type="text"
                                        value={stage.name}
                                        onChange={(e) => handleStageChange(index, 'name', e.target.value)}
                                        placeholder="Stage Name"
                                        className="stage-name-input"
                                    />
                                    <input
                                        type="color"
                                        value={stage.color}
                                        onChange={(e) => handleStageChange(index, 'color', e.target.value)}
                                        className="stage-color-input"
                                        title="Stage Color"
                                    />
                                </div>
                                <input
                                    type="text"
                                    value={stage.description || ''}
                                    onChange={(e) => handleStageChange(index, 'description', e.target.value)}
                                    placeholder="Description (optional)"
                                    className="stage-desc-input"
                                />
                            </div>
                            <button className="delete-stage-btn" onClick={() => handleDeleteStage(index)}>
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))}
                </div>

                <button className="add-stage-btn" onClick={handleAddStage}>
                    <Plus size={16} /> Add Stage
                </button>

                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSave}>Save Changes</button>
                </div>
            </div>
        </div>
    );
};
