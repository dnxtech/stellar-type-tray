//! The Type Tray teaching interface: three functions around one choice type.
//!
//! `Lane` is named by the input of `label` (inside `Job`) and by the result of
//! `preferred` (inside an `Option`). `status` is deliberately unrelated: it only
//! carries a plain text field whose name happens to mention lanes.
#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Env, String, Symbol};

/// The small choice type the reverse lookup starts from.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Lane {
    Local,
    Express,
    Freight,
}

/// A request record that carries a lane one level down.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Job {
    pub lane: Lane,
    pub copies: u32,
}

/// An unrelated record: `lane_note` is free text, not a `Lane`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Report {
    pub lane_note: String,
}

/// The largest run of copies that still goes by the local lane.
const LOCAL_LIMIT: u32 = 50;
/// The largest run of copies that still goes by the express lane.
const EXPRESS_LIMIT: u32 = 500;

#[contract]
pub struct Teaching;

#[contractimpl]
impl Teaching {
    /// Names the print-shop label for a job.
    pub fn label(env: Env, job: Job) -> Symbol {
        match job.lane {
            Lane::Local => Symbol::new(&env, "local"),
            Lane::Express => Symbol::new(&env, "express"),
            Lane::Freight => Symbol::new(&env, "freight"),
        }
    }

    /// Suggests a lane for a number of copies, or nothing for an empty job.
    pub fn preferred(copies: u32) -> Option<Lane> {
        match copies {
            0 => None,
            1..=LOCAL_LIMIT => Some(Lane::Local),
            _ if copies <= EXPRESS_LIMIT => Some(Lane::Express),
            _ => Some(Lane::Freight),
        }
    }

    /// Reports how many bytes of free text a note holds.
    pub fn status(report: Report) -> u32 {
        report.lane_note.len()
    }
}

#[cfg(test)]
mod test;
