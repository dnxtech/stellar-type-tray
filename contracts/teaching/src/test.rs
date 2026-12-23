use super::*;
use soroban_sdk::{Env, String, Symbol};

fn client(env: &Env) -> TeachingClient<'_> {
    TeachingClient::new(env, &env.register(Teaching, ()))
}

#[test]
fn label_names_each_lane() {
    let env = Env::default();
    let client = client(&env);
    for (lane, name) in [
        (Lane::Local, "local"),
        (Lane::Express, "express"),
        (Lane::Freight, "freight"),
    ] {
        let job = Job { lane, copies: 1 };
        assert_eq!(client.label(&job), Symbol::new(&env, name));
    }
}

#[test]
fn preferred_changes_at_the_limits() {
    let env = Env::default();
    let client = client(&env);
    assert_eq!(client.preferred(&0), None);
    assert_eq!(client.preferred(&LOCAL_LIMIT), Some(Lane::Local));
    assert_eq!(client.preferred(&(LOCAL_LIMIT + 1)), Some(Lane::Express));
    assert_eq!(client.preferred(&EXPRESS_LIMIT), Some(Lane::Express));
    assert_eq!(client.preferred(&(EXPRESS_LIMIT + 1)), Some(Lane::Freight));
}

#[test]
fn status_counts_text_only() {
    let env = Env::default();
    let report = Report {
        lane_note: String::from_str(&env, "express"),
    };
    assert_eq!(client(&env).status(&report), 7);
}
